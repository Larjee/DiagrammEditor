package ru.nsu.diagrameditor.service;

import org.springframework.stereotype.Service;
import ru.nsu.diagrameditor.model.Block;
import ru.nsu.diagrameditor.model.Component;
import ru.nsu.diagrameditor.model.Connector;
import ru.nsu.diagrameditor.model.Diagram;
import ru.nsu.diagrameditor.model.Port;
import ru.nsu.diagrameditor.model.Schema;
import ru.nsu.diagrameditor.model.Style;

@Service
public class SchemaValidator {

    public boolean canAddBlock(Diagram diagram, String blockType) {
        return diagram.getSchema().isBlockAllowed(blockType);
    }

    public boolean canConnect(Diagram diagram, String connectorType, Port sourcePort, Port targetPort) {
        Schema schema = diagram.getSchema();
        return schema.isConnectionAllowed(connectorType, sourcePort.getOwner().getType(), targetPort.getOwner().getType())
                && fitsPortLimit(schema, sourcePort)
                && fitsPortLimit(schema, targetPort);
    }

    public boolean canResize(Diagram diagram, Component component, double width, double height) {
        return diagram.getSchema().isSizeAllowed(component.getType(), width, height);
    }

    public boolean canApplyStyle(Diagram diagram, Component component, Style style) {
        return diagram.getSchema().isStyleAllowed(component.getType(), style);
    }

    public void validateExisting(Diagram diagram, Schema schema) {
        for (Component component : diagram.getComponents()) {
            String type = component.getType();
            if (component instanceof Block block) {
                if (!schema.isBlockAllowed(type)) {
                    throw new SchemaViolationException("Block '" + type + "' is not permitted by schema '" + schema.getName() + "'");
                }
                if (!schema.isSizeAllowed(type, block.getWidth(), block.getHeight())) {
                    throw new SchemaViolationException("Size of '" + type + "' exceeds the limits in schema '" + schema.getName() + "'");
                }
                if (block.getPorts().size() > schema.getMaxPorts(type)) {
                    throw new SchemaViolationException("Too many ports on '" + type + "' for schema '" + schema.getName() + "'");
                }
            } else if (component instanceof Connector connector) {
                String source = connector.getSource().getOwner().getType();
                String target = connector.getTarget().getOwner().getType();
                if (!schema.isConnectionAllowed(type, source, target)) {
                    throw new SchemaViolationException("Connector '" + type + "' from '" + source + "' to '" + target
                            + "' is not permitted by schema '" + schema.getName() + "'");
                }
            }
            if (!schema.isStyleAllowed(type, component.getStyle())) {
                throw new SchemaViolationException("Style of '" + type + "' is not permitted by schema '" + schema.getName() + "'");
            }
        }
    }

    private static boolean fitsPortLimit(Schema schema, Port port) {
        Block owner = port.getOwner();
        return owner.getPorts().contains(port) || owner.getPorts().size() < schema.getMaxPorts(owner.getType());
    }
}
